import { authorityInterruptionCopy, storageDiagnosticsCopy } from '../../../app/presentation.js';
import { setProperty, within } from '../../../dom.js';
/** Own diagnostics requests/export and fence late replies independently of UI state. */
export function initializeDiagnosticsPanel(root, options) {
    const element = within(root);
    let disposed = false, diagnosticKey = '', diagnosticEpoch = 0;
    let diagnosticRequest = null;
    const buildVersion = document.createElement('p');
    buildVersion.id = 'build-version';
    buildVersion.className = 'note';
    setProperty(buildVersion, 'textContent', `Atlas extension ${browser.runtime.getManifest().version}`);
    element('diagnostics').append(buildVersion);
    const storageDiagnostic = document.createElement('p');
    storageDiagnostic.id = 'storage-diagnostic';
    storageDiagnostic.className = 'note';
    element('diagnostics').append(storageDiagnostic);
    const runtimeDiagnostic = document.createElement('p');
    runtimeDiagnostic.id = 'runtime-diagnostic';
    runtimeDiagnostic.className = 'note';
    element('diagnostics').append(runtimeDiagnostic);
    const scope = () => element('diagnostic-scope').value === 'all' ? null : Number(options.selected() || -1);
    function refresh() {
        if (disposed || document.hidden || !options.visible() || !element('diagnostics').open) {
            ++diagnosticEpoch;
            diagnosticRequest = null;
            return Promise.resolve();
        }
        const tabId = scope();
        setProperty(element('clear-diagnostics'), 'disabled', tabId === -1);
        setProperty(element('clear-diagnostics'), 'textContent', tabId === null ? 'Clear all logs' : 'Clear selected log');
        if (diagnosticRequest?.scope === tabId)
            return diagnosticRequest.pending;
        const ticket = ++diagnosticEpoch;
        const pending = loadDiagnostics(tabId, ticket).finally(() => { if (diagnosticRequest?.pending === pending)
            diagnosticRequest = null; });
        diagnosticRequest = { scope: tabId, pending };
        return pending;
    }
    async function loadDiagnostics(tabId, ticket) {
        try {
            const response = await browser.runtime.sendMessage({ kind: 'GET_DIAGNOSTICS', tabId });
            if (ticket !== diagnosticEpoch || disposed || !options.visible() || !element('diagnostics').open)
                return;
            if (!Array.isArray(response?.entries))
                throw new Error('DIAGNOSTICS_UNAVAILABLE');
            const runtime = response.runtime;
            const previous = runtime?.previousSession;
            setProperty(runtimeDiagnostic, 'textContent', runtime?.retention === 'UNAVAILABLE'
                ? 'Runtime diagnostics are available for this session, but could not be retained across restart.'
                : previous?.faults.length
                    ? `Retained incident from Atlas ${previous.version}: ${previous.faults.map(f => `${f.subsystem} · ${f.error}${f.controller ? ` · ${f.controller.stage}` : ''}`).join('; ')}. Export diagnostics for numeric code locations.`
                    : 'No retained runtime incident. Diagnostic evidence never changes access permissions.');
            const entries = response.entries;
            setProperty(element('diagnostic-table'), 'hidden', !entries.length);
            setProperty(element('diagnostic-empty'), 'hidden', entries.length > 0);
            if (!entries.length)
                setProperty(element('diagnostic-empty'), 'textContent', tabId === null
                    ? 'No recent events. Navigation events will appear here.' : 'No events for this tab. Choose All tabs to see other activity.');
            const key = JSON.stringify(entries);
            if (key === diagnosticKey)
                return;
            diagnosticKey = key;
            element('diagnostic-rows').replaceChildren(...[...entries].reverse().map((entry) => {
                const row = document.createElement('tr');
                const request = entry.method ? `\n${entry.method}${entry.sourceHostname ? ` from ${entry.sourceHostname}` : ' · no source origin'}${entry.continuationKind ? ` · ${entry.continuationKind}` : ''}` : '';
                for (const value of [String(entry.sequence), `${entry.event}${request}`, `${entry.tabId} / ${entry.navigationId}`, entry.hostname ?? '—',
                    `${entry.outcome ?? '—'}${entry.reason ? ` · ${entry.reason}` : ''}`,
                    entry.journey ? `${entry.journey.id} · ${entry.journey.phase} · ${entry.journey.hopCount}/${entry.journey.maxHops}${entry.journey.endReason ? ` · ${entry.journey.endReason}` : ''}` : '—']) {
                    const cell = document.createElement('td');
                    setProperty(cell, 'textContent', value);
                    row.append(cell);
                }
                return row;
            }));
        }
        catch {
            if (ticket !== diagnosticEpoch || disposed || !options.visible() || !element('diagnostics').open)
                return;
            setProperty(element('diagnostic-table'), 'hidden', true);
            setProperty(element('diagnostic-empty'), 'hidden', false);
            setProperty(element('diagnostic-empty'), 'textContent', 'Recent events could not be loaded.');
            options.feedback('Diagnostics are temporarily unavailable.', 'error');
        }
    }
    element('diagnostics').addEventListener('toggle', () => { void refresh(); });
    element('diagnostic-scope').addEventListener('change', () => { void refresh(); });
    element('clear-diagnostics').addEventListener('click', () => {
        if (disposed)
            return;
        ++diagnosticEpoch;
        diagnosticRequest = null;
        const tabId = scope();
        if (tabId === -1)
            return;
        void browser.runtime.sendMessage({ kind: 'CLEAR_DIAGNOSTICS', tabId }).then(response => {
            if (!Array.isArray(response?.entries))
                throw new Error('DIAGNOSTICS_UNAVAILABLE');
            return refresh();
        }).catch(() => options.feedback('Could not clear diagnostics.', 'error'));
    });
    element('export-diagnostics').addEventListener('click', () => {
        if (disposed)
            return;
        const tabId = scope();
        void browser.runtime.sendMessage({ kind: 'GET_DIAGNOSTICS', tabId }).then((response) => {
            if (disposed)
                return;
            if (!Array.isArray(response?.entries))
                throw new Error('Unavailable');
            const url = URL.createObjectURL(new Blob([JSON.stringify({ format: 'atlas-diagnostics-v1', extensionVersion: browser.runtime.getManifest().version, entries: response.entries, storage: response.storage ?? null, authorityInterruption: response.authorityInterruption ?? null, curatedUpgrade: response.curatedUpgrade ?? null, runtime: response.runtime ?? null }, null, 2)], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'atlas-diagnostics.json';
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }).catch(() => options.feedback('Could not export diagnostics.', 'error'));
    });
    return {
        refresh,
        lastAction(detail) { setProperty(element('action-diagnostic'), 'textContent', detail ? `Last action: ${detail}` : ''); },
        invalidate() { ++diagnosticEpoch; diagnosticRequest = null; },
        dispose() { disposed = true; ++diagnosticEpoch; diagnosticRequest = null; },
        render(view) {
            const managed = view?.managed;
            setProperty(element('managed-conflicts'), 'textContent', managed ? `Allowed sites exceptions in managed data (${managed.conflicts.length}): ${managed.conflicts.join(', ') || 'none'}.` : '');
            setProperty(element('startup-diagnostic'), 'textContent', view?.startup.status === 'FAILED' ? `Startup: ${view.startup.stage} · ${view.startup.reason}` : '');
            const text = [storageDiagnosticsCopy(view?.storage), authorityInterruptionCopy(view?.authorityInterruption)].filter(Boolean).join('\n');
            setProperty(storageDiagnostic, 'textContent', text);
        },
    };
}
