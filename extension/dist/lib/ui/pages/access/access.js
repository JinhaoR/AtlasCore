import { homeAccessSummary } from './home-access.js';
import { canQueueOperation, countdown, accessContextCopy } from '../../app/presentation.js';
import { reconcileChildren, setProperty, within } from '../../dom.js';
const actions = {
    'request-access': ['Request access', ''],
    'allow-access': ['Allow access', ''],
    'open-site': ['Open site', 'secondary'],
    'cancel-request': ['Cancel request', 'destructive'],
    'end-access': ['End access', 'destructive'],
    'end-journey': ['End Journey', 'destructive'],
    'restart-journey': ['Start again', ''],
    'retry-site': ['Retry site', ''],
    dismiss: ['Dismiss', 'secondary'],
};
const phases = {
    waiting: ['Confirmation available in', 'Waiting to confirm access'],
    ready: ['Confirm within', 'Ready to confirm access'],
    active: ['Access expires in', 'Access active'],
    journey: ['Journey expires in', 'Journey active'],
};
/** Compact UI only. Core checks time, scope and persistence. */
export function initializeHomeGreylist(root, options) {
    const el = within(root);
    const rows = new Map();
    let current = null;
    let selectedTab = '';
    let busyFocus = null;
    async function cancelAccess(kind, requestId, hosts) {
        const origin = current?.contexts.find(c => String(c.tabId) === selectedTab && c.hostname && hosts.includes(c.hostname));
        const response = await options.send({ kind, requestId });
        // A failed or uncertain save must never dismiss a request or a newer context.
        if (response?.result?.type === 'COMMITTED' && origin)
            options.dismiss(origin.contextId, origin.navigationId);
    }
    function contextAction(tabId, contextId, command) {
        if (current?.contexts.some(c => c.tabId === tabId && c.contextId === contextId))
            void options.send(command);
    }
    function createRow(item) {
        const id = item.id;
        const node = document.createElement('li');
        node.className = 'temporary-row';
        const copy = document.createElement('span');
        copy.className = 'temporary-copy';
        const name = document.createElement('strong');
        name.className = 'temporary-name';
        const scope = document.createElement('span');
        scope.className = 'temporary-scope';
        const status = document.createElement('span');
        status.className = 'access-status';
        const label = document.createElement('span');
        const timer = document.createElement('span');
        timer.className = 'access-countdown';
        status.append(label, timer);
        copy.append(name, scope, status);
        const group = document.createElement('span');
        group.className = 'temporary-actions';
        node.append(copy, group);
        function button(slot) {
            const control = document.createElement('button');
            control.type = 'button';
            control.addEventListener('click', () => {
                if (!control.disabled && control.isConnected)
                    rows.get(id)?.item[slot]?.run();
            });
            return control;
        }
        const action = button('action'), cancel = button('cancel');
        group.append(action, cancel);
        return { node, item, name, scope, status, label, timer, action, cancel };
    }
    function renderButton(button, action, disabled) {
        setProperty(button, 'hidden', !action);
        setProperty(button, 'disabled', disabled || !action);
        if (!action)
            return;
        const [label, variant] = actions[action.id];
        setProperty(button.dataset, 'action', action.id);
        setProperty(button, 'className', variant ? `${variant} size-small` : 'size-small');
        setProperty(button, 'textContent', label);
    }
    function row(item, disabled) {
        const record = rows.get(item.id) ?? createRow(item);
        record.item = item;
        rows.set(item.id, record);
        setProperty(record.name, 'textContent', item.name);
        setProperty(record.scope, 'hidden', item.scope === item.name);
        setProperty(record.scope, 'textContent', item.scope);
        setProperty(record.scope, 'title', item.scope);
        setProperty(record.status, 'hidden', !item.phase && !item.status);
        setProperty(record.status.dataset, 'phase', item.phase ?? 'context');
        setProperty(record.label, 'textContent', item.phase ? phases[item.phase][0] + ' ' : item.status ?? '');
        setProperty(record.timer, 'textContent', item.remaining ?? '');
        renderButton(record.action, item.action, disabled);
        renderButton(record.cancel, item.cancel, disabled);
        return record.node;
    }
    return { render(view, now, busy, selected) {
            current = view;
            selectedTab = selected;
            const summary = homeAccessSummary(view, now), items = [], journeys = [];
            const disabled = busy || !summary.available || !canQueueOperation(view?.controller);
            for (const p of summary.pending) {
                const waiting = p.outcome === 'WAIT';
                const item = {
                    id: `request:${p.requestId}`, name: options.label(p.hostnames[0]), scope: p.hostnames.join(', '),
                    phase: waiting ? 'waiting' : 'ready', remaining: countdown(waiting ? p.readyAt : p.confirmBy, now),
                    cancel: { id: 'cancel-request', run: () => void cancelAccess('CANCEL_ACCESS', p.requestId, p.hostnames) },
                };
                if (!waiting)
                    item.action = { id: 'allow-access', run: () => void options.send({ kind: 'CONFIRM_ACCESS', requestId: p.requestId }) };
                items.push(item);
            }
            for (const g of summary.grants)
                items.push({
                    id: `grant:${g.requestId}`, name: options.label(g.hostnames[0]), scope: g.hostnames.join(', '),
                    phase: 'active', remaining: countdown(g.expiresAt, now),
                    action: { id: 'open-site', run: () => void options.send({ kind: 'OPEN_DESTINATION', url: `https://${g.hostnames[0]}/` }) },
                    cancel: { id: 'end-access', run: () => void cancelAccess('END_ACCESS', g.requestId, g.hostnames) },
                });
            // A blocked tab's original route resolves here. No fallback to a different tab.
            const context = view?.contexts.find(c => String(c.tabId) === selected);
            if (context?.hostname && !summary.pending.some(p => p.hostnames.includes(context.hostname))
                && !summary.grants.some(g => g.hostnames.includes(context.hostname))) {
                const decision = context.latest?.type === 'ASSESSMENT' ? context.latest.decision : null, scope = context.accessScope;
                const item = { id: `context:${context.contextId}`, name: options.label(context.hostname), scope: context.hostname };
                if (decision?.outcome === 'GREYLIST') {
                    item.cancel = { id: 'dismiss', run: () => options.dismiss(context.contextId, context.navigationId) };
                    if (scope?.status === 'READY') {
                        item.scope = scope.hostnames.join(', ');
                        item.action = { id: 'request-access', run: () => contextAction(context.tabId, context.contextId, { kind: 'START_ACCESS', tabId: context.tabId, scopeId: scope.id }) };
                    }
                    else {
                        item.status = 'Checking address…';
                        if (!disabled)
                            options.prepare(context);
                    }
                }
                else if (decision?.outcome !== 'ALLOW') {
                    const copy = accessContextCopy(context);
                    item.status = copy.label;
                    item.scope = copy.description;
                    if (copy.retryHome)
                        item.action = { id: 'retry-site', run: () => contextAction(context.tabId, context.contextId, { kind: 'OPEN_HOME', tabId: context.tabId }) };
                }
                if (context.effect === 'FAILED')
                    item.scope = 'Firefox could not remove this page. Close the affected tab.';
                if (decision?.outcome !== 'ALLOW')
                    items.unshift(item);
            }
            if (selected && !context)
                items.unshift({ id: 'missing-context', name: 'Tab unavailable',
                    scope: 'The original tab has closed. Open the site again to request access.', status: 'Closed' });
            for (const c of summary.journeys)
                journeys.push({
                    id: `journey:${c.contextId}:${c.journey.id}`, name: options.label(c.journey.rootHostname), scope: `Tab ${c.tabId}`,
                    phase: 'journey', remaining: countdown(c.journey.expiresAt, now),
                    cancel: { id: 'end-journey', run: () => contextAction(c.tabId, c.contextId, { kind: 'CANCEL_JOURNEY', tabId: c.tabId }) },
                });
            if (context?.retry && !summary.journeys.some(c => c.tabId === context.tabId)) {
                const retry = context.retry;
                const item = { id: `retry:${context.contextId}`, name: retry.destinationLabel, scope: 'Journey ended' };
                if (context.effect !== 'REMOVING')
                    item.action = { id: 'restart-journey', run: () => contextAction(context.tabId, context.contextId, { kind: 'RESTART_JOURNEY', tabId: context.tabId, journeyId: retry.journeyId }) };
                journeys.push(item);
            }
            // Only lifecycle changes enter the live region. Ticking text stays in the row.
            const announcements = [];
            const retained = new Set();
            for (const item of [...items, ...journeys]) {
                retained.add(item.id);
                if (item.phase && rows.get(item.id)?.item.phase !== item.phase)
                    announcements.push(`${item.name}. ${phases[item.phase][1]}.`);
            }
            for (const [id, { item }] of rows) {
                if (retained.has(id))
                    continue;
                rows.delete(id);
                if (item.phase === 'active')
                    announcements.push(`${item.name}. Access ended.`);
                else if (item.phase === 'journey')
                    announcements.push(`${item.name}. Journey ended.`);
                else if (item.phase && !retained.has(id.replace('request:', 'grant:')))
                    announcements.push(`${item.name}. Request ended.`);
            }
            if (!summary.available || root.hidden)
                setProperty(el('access-announcement'), 'textContent', '');
            else if (announcements.length)
                setProperty(el('access-announcement'), 'textContent', announcements.join(' '));
            const focused = document.activeElement;
            const inRow = focused?.closest?.('.temporary-row');
            if (root.hidden)
                busyFocus = null;
            else if (focused && inRow) {
                busyFocus = { button: focused, heading: el(focused.closest('#other-journeys') ? 'home-journeys-title' : 'temporary-title') };
            }
            else if (focused !== document.body)
                busyFocus = null;
            reconcileChildren(el('pending-access-list'), items.map(i => row(i, disabled)));
            reconcileChildren(el('other-journeys'), journeys.map(i => row(i, disabled)));
            setProperty(el('temporary-count'), 'textContent', items.length ? `(${items.length})` : '');
            setProperty(el('home-journeys-count'), 'textContent', journeys.length ? `(${journeys.length})` : '');
            setProperty(el('journeys-empty'), 'hidden', !summary.available || !!journeys.length);
            setProperty(el('journeys-unavailable'), 'hidden', summary.available);
            setProperty(el('temporary-empty'), 'hidden', !summary.available || !!items.length);
            setProperty(el('temporary-unavailable'), 'hidden', summary.available);
            if (busyFocus && !busy) {
                const { button, heading } = busyFocus;
                busyFocus = null;
                if (!button.isConnected || button.hidden || button.matches(':disabled'))
                    heading.focus();
                else if (document.activeElement !== button)
                    button.focus();
            }
        } };
}
