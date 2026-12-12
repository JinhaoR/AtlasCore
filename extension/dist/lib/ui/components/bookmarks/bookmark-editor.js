import { renderInlineFeedback } from '../feedback.js';
import { BookmarkSession, defaultBookmarkPages } from '../../presentation/home-bookmarks.js';
import { destinationId } from '../../presentation/home-model.js';
import { reconcileChildren, setAttribute, setProperty, within } from '../../dom.js';
import { presentationCommand, presentationView } from '../../presentation/presentation-client.js';
/** Native dialog over one bookmark draft. It never writes pins as part of Save. */
export function initializeBookmarkEditor(dialog, session, togglePin, open) {
    const el = within(dialog);
    const parent = el('bookmark-parent');
    const shortcutName = el('bookmark-label');
    const nameStatus = el('bookmark-label-status');
    const saveName = el('save-bookmark-label');
    const rows = new Map();
    let entries = [], pins = [], pinEnabled = false;
    let optionsKey = '', trigger = null;
    let labelParent = null, labelBefore = null, labelDirty = false;
    let pendingPinAction = null;
    const entry = () => entries.find(e => destinationId(e) === session.parentId);
    const change = (pages) => session.update(pages);
    function close(discard) {
        if (session.busy || pendingPinAction || !discard && labelDirty)
            return;
        if (discard) {
            session.discard();
            labelDirty = false;
            labelParent = null;
        }
        dialog.close();
        setProperty(dialog, 'hidden', true);
        if (trigger?.isConnected && !trigger.closest('[hidden]'))
            trigger.focus({ preventScroll: true });
    }
    function cancel() {
        if (session.busy || pendingPinAction)
            return;
        if (!session.dirty && !labelDirty || window.confirm('Discard your unsaved edits? Saved bookmarks and access rules stay unchanged.'))
            close(true);
    }
    async function select(id) {
        if (pendingPinAction || session.busy)
            return;
        if ((session.dirty || labelDirty) && !window.confirm('Discard these unsaved edits and switch sites?')) {
            parent.value = session.parentId ?? '';
            return;
        }
        session.discard();
        labelDirty = false;
        labelParent = null;
        const e = entries.find(e => destinationId(e) === id);
        await session.edit(id, e ? defaultBookmarkPages(e) : []);
        render();
    }
    function render() {
        if (!dialog.open)
            return;
        const savedLabel = session.parentId ? presentationView()?.sync.labels[session.parentId] ?? null : null;
        if (labelParent !== session.parentId || !pendingPinAction && !labelDirty && labelBefore !== savedLabel) {
            labelDirty = false;
            labelParent = session.parentId;
            labelBefore = savedLabel;
            setProperty(shortcutName, 'value', labelBefore ?? entry()?.label ?? '');
            setAttribute(shortcutName, 'aria-invalid', null);
            renderInlineFeedback(nameStatus, '');
        }
        const busy = session.busy || pendingPinAction !== null;
        // A name save acknowledges one submitted value. Keep it fixed until the reply.
        setProperty(shortcutName, 'disabled', busy || !entry());
        setProperty(saveName, 'disabled', busy || !entry());
        const pinIndex = pins.indexOf(session.parentId ?? '');
        setProperty(el('pin-up'), 'disabled', busy || pinIndex <= 0);
        setProperty(el('pin-down'), 'disabled', busy || pinIndex < 0 || pinIndex === pins.length - 1);
        const choices = [...entries.map(e => ({ id: destinationId(e), label: e.label })),
            ...(session.saved?.value?.groups ?? []).filter(g => !entries.some(e => destinationId(e) === g.parentId))
                .map(g => ({ id: g.parentId, label: `${g.parentId.replace(/^(host|service):/, '')} · unavailable` }))];
        const key = JSON.stringify(choices);
        if (key !== optionsKey) {
            optionsKey = key;
            reconcileChildren(parent, choices.map(c => new Option(c.label, c.id)));
        }
        setProperty(parent, 'value', session.parentId ?? '');
        setProperty(parent, 'disabled', busy);
        const nodes = session.draft.map((page, index) => {
            let row = rows.get(page.id);
            if (!row) {
                row = document.createElement('li');
                row.className = 'bookmark-edit-row';
                row.dataset.pageId = page.id;
                const nameLabel = document.createElement('label');
                nameLabel.textContent = 'Name';
                const name = document.createElement('input');
                name.maxLength = 100;
                name.autocomplete = 'off';
                name.dataset.field = 'label';
                nameLabel.append(name);
                const urlLabel = document.createElement('label');
                urlLabel.textContent = 'Page URL';
                const url = document.createElement('input');
                url.type = 'url';
                url.maxLength = 4096;
                url.autocomplete = 'off';
                url.spellcheck = false;
                url.dataset.field = 'url';
                urlLabel.append(url);
                for (const [field, input] of [['label', name], ['url', url]])
                    input.addEventListener('input', () => {
                        change(session.draft.map(p => p.id === page.id ? { ...p, [field]: input.value } : p));
                    });
                const actions = document.createElement('div');
                actions.className = 'actions bookmark-row-actions';
                for (const [action, label] of [['up', 'Move up'], ['down', 'Move down'], ['remove', 'Remove']]) {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = action === 'remove' ? 'text-button destructive' : 'text-button';
                    button.dataset.action = action;
                    button.textContent = label;
                    button.addEventListener('click', () => {
                        const list = [...session.draft], i = list.findIndex(p => p.id === page.id);
                        if (i < 0)
                            return;
                        if (action === 'remove')
                            list.splice(i, 1);
                        else {
                            const other = i + (action === 'up' ? -1 : 1);
                            if (other < 0 || other >= list.length)
                                return;
                            [list[i], list[other]] = [list[other], list[i]];
                        }
                        change(list);
                        if (action === 'remove') {
                            const next = list[i] ?? list[i - 1];
                            (next ? rows.get(next.id)?.querySelector('input') : el('add-bookmark-page'))?.focus();
                        }
                        else {
                            // At a boundary the move button becomes disabled. Keep focus in its row.
                            (button.disabled ? row?.querySelector('input') : button)?.focus();
                        }
                    });
                    actions.append(button);
                }
                row.append(nameLabel, urlLabel, actions);
                rows.set(page.id, row);
            }
            setProperty(row.querySelector('[data-field="label"]'), 'value', page.label);
            setProperty(row.querySelector('[data-field="url"]'), 'value', page.url);
            for (const input of row.querySelectorAll('input'))
                setProperty(input, 'disabled', session.busy);
            for (const button of row.querySelectorAll('button')) {
                setProperty(button, 'disabled', session.busy || button.dataset.action === 'up' && index === 0 || button.dataset.action === 'down' && index === session.draft.length - 1);
                setAttribute(button, 'aria-label', `${button.textContent} ${page.label || 'page'}`);
            }
            return row;
        });
        const focused = document.activeElement;
        reconcileChildren(el('bookmark-pages'), nodes);
        if (focused?.isConnected && document.activeElement === document.body)
            focused.focus({ preventScroll: true });
        for (const [id] of rows)
            if (!session.draft.some(p => p.id === id))
                rows.delete(id);
        setProperty(el('bookmark-parent-note'), 'textContent', !entry()
            ? 'This site is unavailable. Its saved pages are retained, but no active pin is shown. Remove all pages and save to clear them.'
            : 'Pages belong to this site only. Saving pages does not change access rules or pin order.');
        setProperty(el('bookmark-empty'), 'hidden', session.draft.length > 0);
        const message = session.busy ? 'Saving pages…' : session.conflict ? 'Another Atlas page saved newer bookmarks. Your edits are retained. Review the saved version before overwriting it.'
            : session.failure === 'INVALID' ? 'Give every page a name and a supported full HTTP(S) URL without embedded credentials. Maximum 100 pages per site.'
                : session.failure === 'UNAVAILABLE' ? 'Saved pages are unavailable. Retry when storage is available.'
                    : session.failure === 'UNCERTAIN' ? 'Atlas could not verify the save. Your edits are still here.'
                        : session.failure === 'FAILED' ? 'Pages could not be saved. Your edits are still here. Retry to save them.'
                            : session.dirty ? 'Unsaved page edits. Home still uses saved bookmarks.' : 'Saved pages. Browsing permission is unchanged.';
        const tone = session.busy ? null : session.conflict || session.failure === 'UNCERTAIN' ? 'uncertain'
            : session.failure === 'UNAVAILABLE' ? 'unavailable' : session.failure ? 'error' : null;
        renderInlineFeedback(el('bookmark-status'), message, tone);
        setProperty(el('save-bookmarks'), 'disabled', busy || !session.dirty || session.conflict || !session.saved);
        setAttribute(el('save-bookmarks'), 'aria-busy', session.busy && !session.reviewed ? 'true' : null);
        setProperty(el('save-bookmarks'), 'textContent', session.failure && session.failure !== 'INVALID' ? 'Retry save' : 'Save pages');
        setProperty(el('add-bookmark-page'), 'disabled', session.busy || !entry() || session.draft.length >= 100);
        setProperty(el('cancel-bookmarks'), 'disabled', busy);
        setProperty(el('review-bookmark-conflict'), 'hidden', !session.conflict);
        setProperty(el('review-bookmark-conflict'), 'disabled', session.busy);
        const review = session.reviewed?.value?.groups.find(g => g.parentId === session.parentId)?.pages ?? [];
        const reviewText = session.reviewed ? review.length ? review.map(p => `${p.label}\n${p.url}`).join('\n\n') : 'No page override is saved for this site.' : '';
        setProperty(el('bookmark-latest'), 'textContent', reviewText);
        setProperty(el('bookmark-conflict-review'), 'hidden', !session.reviewed);
        setProperty(el('save-reviewed-bookmarks'), 'disabled', busy || !session.reviewed);
        setAttribute(el('save-reviewed-bookmarks'), 'aria-busy', session.busy && session.reviewed ? 'true' : null);
        setProperty(el('pin-bookmark-parent'), 'disabled', !entry() || !pinEnabled || busy);
        setProperty(el('pin-bookmark-parent'), 'textContent', pins.includes(session.parentId ?? '') ? 'Unpin site' : 'Pin site');
        const service = el('bookmark-service-pages'), defaults = entry() ? defaultBookmarkPages(entry()) : [];
        const serviceKey = JSON.stringify(defaults);
        if (service.dataset.key !== serviceKey) {
            service.dataset.key = serviceKey;
            reconcileChildren(service, defaults.map(p => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'text-button';
                button.textContent = p.label;
                button.addEventListener('click', () => open(p.url));
                return button;
            }));
        }
        setProperty(el('bookmark-service-entry-points'), 'hidden', !entry());
        for (const button of service.querySelectorAll('button'))
            setProperty(button, 'disabled', !pinEnabled || session.failure === 'UNAVAILABLE');
    }
    async function savePinAction(button, work) {
        if (pendingPinAction || session.busy || button.disabled)
            return;
        pendingPinAction = button;
        setAttribute(button, 'aria-busy', 'true');
        renderInlineFeedback(nameStatus, button === saveName ? 'Saving shortcut name…' : 'Saving pin order…');
        render();
        try {
            await work();
        }
        finally {
            pendingPinAction = null;
            setAttribute(button, 'aria-busy', null);
            render();
            if (dialog.open && document.activeElement === document.body)
                (button.disabled ? shortcutName : button).focus();
        }
    }
    shortcutName.addEventListener('input', () => {
        labelDirty = true;
        setAttribute(shortcutName, 'aria-invalid', null);
        renderInlineFeedback(nameStatus, 'Unsaved shortcut name.');
    });
    saveName.addEventListener('click', () => {
        const id = session.parentId, label = shortcutName.value.trim();
        if (!id)
            return;
        if (!label) {
            setAttribute(shortcutName, 'aria-invalid', 'true');
            renderInlineFeedback(nameStatus, 'Enter a shortcut name.', 'error');
            shortcutName.focus();
            return;
        }
        void savePinAction(saveName, async () => {
            try {
                await presentationCommand({ kind: 'PIN_LABEL', id, label, before: labelBefore });
                labelBefore = presentationView()?.sync.labels[id] ?? null;
                labelDirty = false;
                setProperty(shortcutName, 'value', label);
                renderInlineFeedback(nameStatus, 'Shortcut name saved. Site access is unchanged.');
            }
            catch {
                renderInlineFeedback(nameStatus, 'Could not verify the saved name. Your text is here. Check for changes in another window before retrying.', 'error');
            }
        });
    });
    for (const direction of ['up', 'down']) {
        const button = el(`pin-${direction}`);
        button.addEventListener('click', () => {
            const before = [...pins], next = [...pins], i = next.indexOf(session.parentId ?? ''), j = i + (direction === 'up' ? -1 : 1);
            if (i < 0 || j < 0 || j >= next.length)
                return;
            [next[i], next[j]] = [next[j], next[i]];
            void savePinAction(button, async () => {
                try {
                    await presentationCommand({ kind: 'PIN_ORDER', before, pins: next });
                    pins = next;
                    renderInlineFeedback(nameStatus, 'Pin order saved.');
                }
                catch {
                    renderInlineFeedback(nameStatus, 'Could not verify the saved pin order. Review the order before retrying.', 'error');
                }
            });
        });
    }
    parent.addEventListener('change', () => void select(parent.value));
    el('add-bookmark-page').addEventListener('click', () => {
        change([...session.draft, { id: crypto.randomUUID(), label: '', url: '' }]);
        el('bookmark-pages').lastElementChild?.querySelector('input')?.focus();
    });
    el('cancel-bookmarks').addEventListener('click', cancel);
    dialog.addEventListener('cancel', e => { e.preventDefault(); cancel(); });
    el('save-bookmarks').addEventListener('click', () => void session.save().then(ok => { if (ok)
        close(false); }));
    el('review-bookmark-conflict').addEventListener('click', () => void session.reviewLatest());
    el('save-reviewed-bookmarks').addEventListener('click', () => void session.save(true).then(ok => { if (ok)
        close(false); }));
    el('pin-bookmark-parent').addEventListener('click', () => { if (session.parentId)
        togglePin(session.parentId); });
    return {
        render(next, order, enabled) { entries = next; pins = order; pinEnabled = enabled; render(); },
        async open(id, from) {
            trigger = from ?? document.activeElement;
            if (!session.saved)
                await session.refresh();
            const retained = session.parentId && (entries.some(e => destinationId(e) === session.parentId)
                || session.saved?.value?.groups.some(g => g.parentId === session.parentId)) ? session.parentId : undefined;
            const target = id ?? retained ?? pins.find(p => entries.some(e => destinationId(e) === p))
                ?? (entries[0] ? destinationId(entries[0]) : session.saved?.value?.groups[0]?.parentId);
            if (!target || !session.saved)
                return;
            if (!session.dirty) {
                const e = entries.find(e => destinationId(e) === target);
                await session.edit(target, e ? defaultBookmarkPages(e) : []);
            }
            setProperty(dialog, 'hidden', false);
            dialog.showModal();
            render();
            el('bookmark-editor-title').focus();
        },
    };
}
