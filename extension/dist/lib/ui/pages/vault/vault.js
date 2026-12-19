import { reconcileChildren, setAttribute, setProperty, within } from '../../dom.js';
import { hasCommittedCollection } from '../../app/data-view.js';
import { deadlineLabel, decisions, readyCount } from './vault-presentation.js';
const groups = ['ready', 'waiting', 'conflict'];
function node(tag, className = '') {
    const element = document.createElement(tag);
    if (className)
        element.className = className;
    return element;
}
export function initializeVault(root, options) {
    const el = within(root), bulk = el('confirm-sites');
    const records = new Map();
    const notice = el('vault-notice');
    let readySites = [];
    let pressing = null;
    let focus = null;
    let submitting = false;
    let interrupted = false;
    el('vault-recovery').addEventListener('click', options.recover);
    async function submit(command, message) {
        if (submitting)
            return;
        submitting = true;
        setProperty(notice, 'textContent', '');
        try {
            const result = await options.send(command);
            if (result?.result?.type === 'COMMITTED')
                setProperty(notice, 'textContent', message);
        }
        finally {
            submitting = false;
            // Reread on every outcome. No replay, including after a lost response.
            options.settled();
        }
    }
    // The target belongs to the displayed button when the gesture starts.
    // Never pick up a newly ready item between pointerdown/Space and click.
    const capture = () => { interrupted = false; pressing = readySites; };
    const release = () => {
        pressing = null;
        setProperty(bulk, 'textContent', `Confirm all (${readySites.length})`);
    };
    bulk.addEventListener('pointerdown', capture);
    bulk.addEventListener('pointercancel', release);
    // A refresh may disable the button and dispatch blur before the click.
    // Disarm that gesture instead of letting the click select a different set.
    bulk.addEventListener('blur', () => {
        if (pressing)
            interrupted = true;
        release();
    });
    bulk.addEventListener('keydown', event => {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat)
            capture();
    });
    bulk.addEventListener('click', () => {
        if (interrupted) {
            interrupted = false;
            return;
        }
        const proposalIds = pressing ?? readySites;
        release();
        if (!bulk.disabled && proposalIds.length >= 2)
            void submit({ kind: 'CONFIRM_SITES', proposalIds }, `${proposalIds.length} site changes confirmed.`);
    });
    function createRow(id) {
        const row = node('li', 'vault-row');
        row.dataset.proposalId = String(id);
        const copy = node('div', 'vault-description'), name = node('strong');
        const terms = node('div', 'vault-rule'), more = node('details'), summary = node('summary'), list = node('ul');
        more.append(summary, list);
        copy.append(name, terms, more);
        const when = node('div', 'vault-when'), label = node('span'), time = node('time');
        when.append(label, time);
        const actions = node('div', 'vault-actions');
        function action(key, title, style, handler) {
            const button = node('button', style + ' size-small');
            button.type = 'button';
            button.dataset.action = key;
            button.id = `vault-${id}-${key}`;
            button.textContent = title;
            button.addEventListener('click', () => {
                if (button.isConnected && !button.hidden && !button.disabled && records.has(id))
                    handler();
            });
            actions.append(button);
            return button;
        }
        const confirm = action('confirm', 'Confirm', 'primary', () => {
            void submit({ kind: 'CONFIRM_POLICY', proposalId: id }, 'Change confirmed.');
        });
        const edit = action('edit', 'Edit', 'text-button', () => options.edit(id, records.get(id).item.kind));
        const cancel = action('cancel', 'Cancel', 'text-button destructive', () => {
            void submit({ kind: 'CANCEL_POLICY', proposalId: id }, 'Change cancelled. Your saved rules are unchanged.');
        });
        row.append(copy, when, actions);
        return { row, name, terms, more, summary, list, label, time, confirm, edit, cancel,
            key: '', item: null };
    }
    function update(item, disabled, now) {
        const r = records.get(item.id) ?? createRow(item.id);
        records.set(item.id, r);
        r.item = item;
        setProperty(r.name, 'textContent', item.name);
        const key = JSON.stringify([item.terms, item.details]);
        if (key !== r.key) {
            r.key = key;
            const limit = item.kind === 'SETTINGS' ? item.terms.length : 3;
            const extra = [...item.terms.slice(limit), ...item.details];
            const lines = (values, tag) => values.map(value => {
                const line = node(tag);
                line.textContent = value;
                return line;
            });
            r.terms.replaceChildren(...lines(item.terms.slice(0, limit), 'p'));
            setProperty(r.more, 'hidden', !extra.length);
            setProperty(r.summary, 'textContent', `Show ${extra.length} more ${extra.length === 1 ? 'detail' : 'details'}`);
            r.list.replaceChildren(...lines(extra, 'li'));
        }
        const soon = item.deadline - now <= 3_600_000;
        setProperty(r.label, 'textContent', item.phase === 'ready' ? soon ? 'Confirm within' : 'Confirm by'
            : item.phase === 'waiting' ? soon ? 'Ready in' : 'Ready' : soon ? 'Expires in' : 'Expires');
        setProperty(r.time, 'textContent', deadlineLabel(item.deadline, now));
        setProperty(r.time, 'title', new Date(item.deadline).toLocaleString());
        setProperty(r.confirm, 'hidden', item.phase !== 'ready');
        setProperty(r.edit, 'hidden', item.kind !== 'SITE' && item.kind !== 'SETTINGS');
        for (const button of [r.confirm, r.edit, r.cancel]) {
            setProperty(button, 'disabled', disabled || !!button.hidden);
            setAttribute(button, 'aria-label', `${button.textContent} · ${item.name}`);
        }
        return r.row;
    }
    function render(view, now, busy, attempted, visible) {
        const controller = view?.controller, snapshot = controller?.snapshot;
        const available = !!snapshot && hasCommittedCollection(controller);
        const loading = !attempted || view?.startup?.status === 'LOADING' || controller?.status === 'LOADING';
        const conflicts = view?.vaultConflicts ?? [];
        if (!visible) {
            focus = null;
            pressing = null;
            setProperty(notice, 'textContent', '');
            return available ? readyCount(snapshot, now, conflicts) : 0;
        }
        const items = available ? decisions(snapshot, now, conflicts, options.label) : [];
        const ready = items.filter(item => item.phase === 'ready');
        const active = document.activeElement;
        if (active && root.contains(active))
            focus = active;
        else if (active && active !== document.body)
            focus = null;
        setProperty(el('vault-unavailable'), 'hidden', available);
        if (!available)
            setProperty(el('vault-unavailable'), 'textContent', loading
                ? 'Checking pending changes…' : 'Atlas could not verify your saved changes.');
        setProperty(el('vault-recovery'), 'hidden', available || loading);
        setProperty(el('vault-empty'), 'hidden', !available || items.length > 0);
        const affected = !!(view?.pendingAccess?.length || view?.temporaryAccess?.length ||
            view?.contexts.some(c => c.journey && c.journey.phase !== 'ENDED' && c.journey.expiresAt > now));
        const impact = items.some(item => item.policy && item.phase !== 'conflict') && affected;
        setProperty(el('vault-impact'), 'hidden', !impact);
        if (impact)
            setProperty(el('vault-impact'), 'textContent', 'Confirming site changes ends current temporary visits, requests and Journeys.');
        const previousCount = records.size;
        const keep = new Set(items.map(item => item.id));
        const transitions = items.filter(item => records.get(item.id)?.item?.phase !== item.phase);
        for (const id of records.keys())
            if (!keep.has(id))
                records.delete(id);
        for (const group of groups) {
            const rows = items.filter(item => item.phase === group).map(item => update(item, busy, now));
            reconcileChildren(el(`${group}-list`), rows);
            setProperty(el(`vault-${group}`), 'hidden', rows.length === 0);
        }
        readySites = ready.filter(item => item.kind === 'SITE').map(item => item.id);
        setProperty(el('vault-bulk'), 'hidden', readySites.length < 2);
        setProperty(bulk, 'disabled', busy || readySites.length < 2);
        if (!pressing)
            setProperty(bulk, 'textContent', `Confirm all (${readySites.length})`);
        if (transitions.length || previousCount !== items.length)
            setProperty(el('vault-phase'), 'textContent', available ? `${ready.length} ready to confirm. ${items.filter(i => i.phase === 'waiting').length} waiting.` : '');
        if (focus && !busy) {
            const target = focus.isConnected && !focus.closest('[hidden]') && !focus.matches(':disabled') ? focus : el('vault-heading');
            if (document.activeElement !== target)
                target.focus({ preventScroll: target === focus });
            focus = null;
        }
        return ready.length;
    }
    return { render };
}
